<?php
session_start();
include_once("../connections/connection.php");
$usid = $_SESSION['userid'];
  	 $name = $_SESSION['username'] ;
	 
	//get form varaibles
	//get form variables
	$studid = $_GET['regno'];
	$level = $_GET['l'];
	$session = 20261;
	//get report sheet variables
	$query_repo = mysql_query("select t1.bbid, t1.studid, t1.cid, t1.session, t1.bquant, t1.mid, t1.bamount, t1.btotal,  t3.material,
								squant, samount, dquant, t3.type  from schoolmt.book_by as t1
								left join schoolmt.materials as t3 on t3.mid = t1.mid
								WHERE t1.studid ='$studid' and session ='$session' and squant != 0 and squant > dquant
								order by t3.type");
	

	$query_student = mysql_query("SELECT t2.regno, concat(t2.lname, ' ', t2.fname, ' ', IFNULL(t2.mname, '')) as name, t2.studid, 
								t3.class, t3.cid, t3.deptid
								from schoolinfo.student_tb as t2
								left JOIN schoolinfo.class as t3 on t2.class = t3.cid
								WHERE t2.studid ='$studid'");
	$row_student = mysql_fetch_array($query_student);
	
	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - School Materials</title>

<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />

<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>
<script type="text/javascript" src="../script/schooldata.js"> </script>
<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		 
                    
                    
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
    
                                          <td width="78%" class="main_content">
                                                	
                                                    
                                              <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                              <form name="frm" action="supply_bookconf.php" method="post">      
                                               		  <tr class="me">
                                               		    <td class="ui-corner-top" colspan="5" style="padding:1%;">SUPPLY BOOKS AND  SCHOOL ITEMS TO STUDENT</td> 
                                       		    </tr>
                                                      <tr>
                                                        <td colspan="3" style="color:#09C; font-weight:bold;">
                                                          
                                                          <?php   
		echo $row_student['name']. " -->> ". $row_student['regno'] . " --( " . $row_student['class'] . " )";
		
		?>
                                                        
                                                        </td>
                                                        <td colspan="2" style="color:#09C; font-weight:bold;">&nbsp;&nbsp;&nbsp;&nbsp; Select Date
                                                       &nbsp;&nbsp;&nbsp;&nbsp; <input type="text" name="fdate" size="20" required ="required" id="date1" /></td>
                                                </tr>
      
                                                            
        
         <tr style="background-color:#000; font-weight:bold; color:#EEE"> 
    	<td> School Items
        					<input type="hidden" name="studid" value="<?php echo $row_student['studid'];  ?>" /> 
							<input type="hidden" name="cid" value="<?php echo $row_student['cid'];  ?>" /> 
                            <input type="hidden" name="deptid" value="<?php echo $row_student['deptid'];  ?>" /> 
                            <input type="hidden" name="session" value="<?php echo $session;  ?>" />  
        </td>
        <td> Quantity Bought</td>
        <td>Total Amount</td>
        <td>Quantity Supplied</td>
        <td align="center">Supply</td>
        </tr>
    <?php
		$num = 1;
		$tt = 0;
	
		while($row_assess = mysql_fetch_array($query_repo))
		{
			if($num%2 ==1)
			{   $btt = $row_assess['samount'];
				$unt = $row_assess['bamount'];
				
	?>
    <tr style="background-color:#DDD; font-weight:bold; "> 
    	<td> <?php  echo $row_assess['material']; ?>
        <input type="hidden" name="mid[]" value="<?php  echo $row_assess['mid']; ?>" />
        <input type="hidden" name="bbid[]" value="<?php  echo $row_assess['bbid']; ?>" />
        <input type="hidden" name="unt[]" value="<?php  echo $unt;  ?>" />
        <input type="hidden" name="type[]" value="<?php  echo $row_assess['type']; ?> " />
        </td>
        <td align="center"><?php  echo $row_assess['squant']; ?> </td>
        <td align="center"> <?php  echo $row_assess['samount']; ?></td>
        <td align="center"><?php  echo $row_assess['dquant']; ?></td>
        <td align="center"> <input type="text" name="buy[]" size="15"  /></td>
        </tr>
    <?php
			}
			if($num%2 ==0)
			{
				$unt = $row_assess['bamount'];
				$btt = $row_assess['samount'];
	?>
    <tr style="background-color:#BBB; font-weight:bold; "> 
    	<td> <?php  echo $row_assess['material']; ?>
        	 <input type="hidden" name="mid[]" value="<?php  echo $row_assess['mid']; ?>" />
              <input type="hidden" name="bbid[]" value="<?php  echo $row_assess['bbid']; ?>" />
       		 <input type="hidden" name="unt[]" value="<?php  echo $unt;  ?>" />
             <input type="hidden" name="type[]" value="<?php  echo $row_assess['type']; ?> " />
        </td>
        <td align="center"><?php  echo $row_assess['squant']; ?> </td>
        <td align="center"> <?php  echo $row_assess['samount']; ?></td>
        <td align="center"><?php  echo $row_assess['dquant']; ?></td>
        <td align="center"> <input type="text" name="buy[]" size="15"  /></td>
        </tr>
    <?php
			}
			$num++;
			$tt += $btt;
		}
	?>
        
         <tr>
          <td>&nbsp;</td>
          <td align="center" style="color:#09C; font-weight:bold;">Total amount</td>
          <td align="center" style="color:#09C; font-weight:bold;">  <?php  echo $tt;?></td>
          <td>&nbsp;</td>
          <td>&nbsp;</td>
         </tr>
         <tr>
          <td colspan="5">
          <br /> 
          <hr  style=" color:#03F"/></td></tr>
         
   
                                   <tr id='bgg'>
                                                              <td></td> <td colspan="2"><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td> 
                                                        <td colspan="2"> 
                                                        </td>
                                   </tr>
          </form>   
          <tr>
          <td colspan="5">
     <?php
			if(isset($_POST['send']))
			{
				
			}
	 ?>        
     </td>
     
     	</tr>
                                              </table>
             
                                                
                                                
                                                
                                                
                                              
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                          </td>
                                                
                                                
                                                
                                                
                                            
                                        
                                        </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                   
        
        
        </div>
	<?php
	
	mysql_close($schoolcon);
	?>			
</body>
</html>

<!--  
1 get the class list
2. get the pupils in the class
3. use a link to selesct the dedials of each pupils and  update the promotion details of that pupils
4 update the conduct, interst, and attitude of each pupils in the class


->
<?php
	include_once("../connections/connection.php");	
	
	$session = $_POST['sess'];
	$class = $_POST['class'];
	
	
	$listquery = mysql_query("SELECT distinct(t1.studid) as id, regno, concat(lname,  ' ', fname, ' ', IFNULL(mname,' '))as name 
							 from schoolassess.assessment as t1 
							left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
							WHERE t1.cid = '$class' and t1.session = '$session' and t2.completed =0 and  transfere =0 and  dead = 0
							order by lname, fname");
		
		$qcl = mysql_query("SELECT class from schoolinfo.class WHERE cid = '$class'") or die(mysql_error());
		$fcl =  mysql_fetch_array($qcl);					
	
?>


<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>complete</title>
<style type="text/css">
.me1 td{padding:1%; font-size:13px; font-weight:bold; color:#FFF; background-color:#0CC }
#footer_bottom,#header { background-color:#0CC; }
</style>

<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>

</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">           
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
        
                                                <td width="79%" class="main_content">
                                                	
                                                    
                                                    <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                                    		<tr class="me1">
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;"><span class="ui-corner-top" style="padding:1%;">COMPLETED  STUDENT</span></td> </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">&nbsp;</td> 
                                                      </tr>                                                       
      <form name="frm" action="complete2.php" method="post">
      	  <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:18px">
        <td width="11%">No.</td> 
        <td width="20%">  Registration No. </td> 
        <td width="69%"> Name of Students 
        	<input type="hidden" name="class" value="<?php echo $class; ?>" />
            <input type="hidden" name="sess" value="<?php echo $session; ?>" />
        </td>
        </tr>
        <?php
			if (mysql_num_rows($listquery) ==0)
			{
				echo "<div align=center style='color:red; font-size:18px'>";
				echo "There is no sudent in ". $fcl['class']; exit;
				echo "</div>";
			}
			
	  	$num = 1;
		
	
	  	while($rowlist = mysql_fetch_array($listquery))
		{
			
			if($num%2 ==1)
			{
	  ?>
      <tr style="background-color:#DDD">
        <td><?php  echo $num;?></td> 
        <td> <?php echo $rowlist['regno']; ?>
        	<input type ="hidden" name = "studid[]" value ="<?php echo $rowlist['id']; ?>" />
         </td> 
        <td>  <?php echo $rowlist['name']; ?></td>
        </tr>
         <?php
			}
			else
			if($num%2 ==0)
			{
	  ?>
      <tr style="background-color:#AAA">
        <td><?php  echo $num;?></td> 
        <td> <?php echo $rowlist['regno']; ?>
        	<input type="hidden" name = "studid[]" value="<?php echo $rowlist['id']; ?>" />
         </td> 
        <td>  <?php echo $rowlist['name']; ?></td>
        </tr>
         <?php
			}
		 	$num ++;
		}
		 ?>
          
   
                   <tr id='bgg'>
                  <td></td> <td><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td> 
                                                              <td></td></tr>
       </form>                       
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
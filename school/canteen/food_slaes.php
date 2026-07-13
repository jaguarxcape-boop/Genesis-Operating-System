<?php
session_start();
include_once("../connections/connection.php");
$usid = $_SESSION['userid'];
  	 $name = $_SESSION['username'] ;
	 
	//get form varaibles
	//get form variables
	
	// get student details from the database
	$query_session = mysql_query("SELECT session, year from schoolassess.current_session");
	$gt_session = mysql_fetch_assoc($query_session);
	$csession =	$gt_session['session'];
	
	//get report sheet variables


	$query_student = mysql_query("select typid, type_name from schoolmt.food_type");
	
	
	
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
                                              <form name="frm" action="food_slaesconf.php" method="post" target="_new">      
                                               		  <tr class="me">
                                               		    <td class="ui-corner-top" colspan="5" style="padding:1%;"><span class="ui-corner-top" style="padding:1%;">DAILY  SALES FOOD ITEMS IN THE SCHOOL</span></td> 
                                       		    </tr>
                                                      <tr>
                                                        <td colspan="2" style="color:#09C; font-weight:bold;">
                                                          
                                                      
                                                        </td>
                                                        <td colspan="3" style="color:#09C; font-weight:bold;">&nbsp;&nbsp;&nbsp;&nbsp; Select Date
                                                       &nbsp;&nbsp;&nbsp;&nbsp; <input type="text" name="fdate" size="20" required ="required" id="date1" /></td>
                                                </tr>
      
                                                            
        
         <tr style="background-color:#000; font-weight:bold; color:#EEE"> 
    	<td>S/N</td>
    	<td colspan="3">Food Sold
    	  <input type="hidden" name="session" value="<?php echo $csession;  ?>" /></td>
    	<td width="29%" align="center">Buying</td>
        </tr>
    <?php
		$num = 1;
		$tt = 0;
	
		while($row_assess = mysql_fetch_array($query_student))
		{
			if($num%2 ==1)
			{  
				
	?>
    <tr style="background-color:#DDD; font-weight:bold; "> 
    	<td><?php  echo $num; ?></td>
    	<td colspan="3"><?php  echo $row_assess['type_name']; ?>
          <input type="hidden" name="typid[]" value="<?php  echo $row_assess['typid']; ?>" /></td>
    	<td align="center"> <input type="text" name="buy[]" size="15"  /></td>
        </tr>
    <?php
			}
			if($num%2 ==0)
			{
	?>
    <tr style="background-color:#BBB; font-weight:bold; "> 
    	<td><?php  echo $num;?></td>
    	<td colspan="3"><?php  echo $row_assess['type_name']; ?>
          <input type="hidden" name="typid[]" value="<?php  echo $row_assess['typid']; ?>" /></td>
    	<td align="center"> <input type="text" name="buy[]" size="15"  /></td>
        </tr>
    <?php
			}
			$num++;
			
		}
	?>
        
         
         <tr>
          <td colspan="5">
          <br /> 
          <hr  style=" color:#03F"/></td></tr>
         
   
                                   <tr id='bgg'>
                                                              <td width="11%"></td> <td>&nbsp;</td> 
                                                        <td> 
                                                        </td>
                                                        <td></td>
                                                        <td><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td>
                                   </tr>
          </form>   
          <tr>
          <td colspan="5">
       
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

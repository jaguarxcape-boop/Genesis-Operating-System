<?php
include_once("../connections/connection.php");

// get variables from previous form
$payid = $_GET['payid'];

//echo $payid;

//get table equivalent variables
$qu_get = mysql_query("SELECT payid, st_fees_id, studid, fdate, amount, session from schoolacc.fees_pay_tb
						WHERE payid = '$payid'") or die(mysql_error());
						
$rs_get = mysql_fetch_array($qu_get);

//echo 	$rs_get['st_fees_id'];
$fname = $rs_get['studid'];

$qu_name = mysql_query("SELECT	concat(lname, ' ', fname, ' ', IFNULL(mname, ' ')) as name from schoolinfo.student_tb 
						where studid = '$fname'") or die(mysql_error());
$rs_name = mysql_fetch_array($qu_name);


?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title> St Francis' - Edit Fees </title>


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
                                        
                                        		

                                                <td class="main_content">
                                                	
                                                    
                                                    <table class="ui-corner-all" border="0" id='mid' style="margin-top:1%;">
                                                    
                                                    		<tr class="me">
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;">ADMISSION REQUIREMENT</td> </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">
                                                          </td> </tr>
                                                            
           <form name="frm" action="edit_feescon.php" method="post">                                                 
      <tr>
       <td width="18%" class="gred">Name of Pupil
        </td> <td colspan="2">
         <input type='text' name="name" size="80" value="<?php echo $rs_name['name']; ?>" disabled="disabled" id="disabled" />
        
         <input type="hidden" name="payid" value="<?php  echo $rs_get['payid'];?>" /> &nbsp; &nbsp;&nbsp;</td> </tr> 
                                                         
        <tr>
          <td class="gred">Initial Amount</td> <td width="61%">
              <input type='text' name="long_name" size="30"  disabled="disabled" id="disabled" value="<?php echo $rs_get['amount']; ?>"/ >
            </td> <td width="21%" style="color:#F00;">&nbsp;</td></tr>
         
     <tr>
       <td class="gred">New Amount</td> <td colspan="2">
           <input type="text" name="amount" size="20" required= "required"/>
           
    
              <tr id='bgg'><td></td> <td>
                                                            
                                                            <input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/>
                                                            </td> <td></td></tr>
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
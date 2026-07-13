<?php
include_once("../connections/connection.php");	
		
	session_start();
	
	 $usid = $_SESSION['userid'];
  	 $name = $_SESSION['username'] ;		
	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>mem exp</title>
<style type="text/css">
.me1 td{padding:1%; font-size:13px; font-weight:bold; color:#FFF; background-color:#0CC }
</style>

<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>
<script type="text/javascript" src="../script/schooldata.js" > </script>
<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
<div id="container" class=" ui-widget ui-corner-all">
        
		            
                    
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
                                        
   
                                                
                                                
                                                
                                                <td class="main_content">
                                                	
                                                    
                                                    <table class="ui-corner-all" border="0" id='mid' style="margin-top:0%;">
                                                    
                                                    		<tr class="me1">
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;"><span class="ui-corner-top" style="padding:1%;">SCHOOL EXPENSES</span></td> </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">Please enter  details below</td> </tr>
                                                            
           <form name="frm" action="expenses2.php" method="post"> 
                                                         
        <tr>
          <td width="19%" class="gred">Payee
            <div style="color:#F00; float:right; font-size:16px" >* </div>
            </td> <td width="69%">
              <input type='text' name="payee" size="50" required= "required"/>
            </td> <td width="12%" style="color:#F00;">&nbsp;</td></tr>
       <tr>
     		<td class="gred">PV No
              <div style="color:#F00; float:right; font-size:16px" >* </div>
            </td> <td colspan="2">
            <input type="text" name="pvno" size="50" required= "required"/>
            </td></tr>
            <tr>
     		<td class="gred">Cheque No
              
            </td> <td colspan="2">
            <input type="text" name="cheque" size="50" />
            </td></tr>
         
     <tr>
       <td class="gred"> Date 
         <div style="color:#F00; float:right; font-size:16px" >* </div>
         </td> <td colspan="2">
           <input type="text" name="pdate" id="date" required= "required" />
         </td></tr>
                                                            <tr id='bgg'><td></td> <td><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td> <td>&nbsp;</td></tr>
       </form>        
       
       
       <tr> 
       <td colspan="3">&nbsp;</td>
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